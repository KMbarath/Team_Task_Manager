from datetime import datetime
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.extensions import db
from app.models import Task, Project
from app.utils import is_project_lead, is_project_member, get_membership

tasks_bp = Blueprint("tasks", __name__)

VALID_STATUSES = {"todo", "in_progress", "done"}
VALID_PRIORITIES = {"low", "medium", "high"}


def _parse_due_date(value):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return "invalid"


@tasks_bp.get("/projects/<int:project_id>/tasks")
@jwt_required()
def list_tasks(project_id):
    user_id = int(get_jwt_identity())
    Project.query.get_or_404(project_id)
    if not is_project_member(project_id, user_id):
        return jsonify({"error": "You are not a member of this project"}), 403

    status = request.args.get("status")
    assigned_to = request.args.get("assigned_to")

    query = Task.query.filter_by(project_id=project_id)
    if status and status in VALID_STATUSES:
        query = query.filter_by(status=status)
    if assigned_to:
        query = query.filter_by(assigned_to=int(assigned_to))

    tasks = query.order_by(Task.created_at.desc()).all()
    return jsonify({"tasks": [t.to_dict() for t in tasks]}), 200


@tasks_bp.post("/projects/<int:project_id>/tasks")
@jwt_required()
def create_task(project_id):
    user_id = int(get_jwt_identity())
    Project.query.get_or_404(project_id)
    if not is_project_lead(project_id, user_id):
        return jsonify({"error": "Only project leads can create tasks"}), 403

    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title or len(title) < 2:
        return jsonify({"error": "Task title must be at least 2 characters"}), 400
    if len(title) > 200:
        return jsonify({"error": "Task title must be 200 characters or fewer"}), 400

    status = (data.get("status") or "todo").strip().lower()
    priority = (data.get("priority") or "medium").strip().lower()
    if status not in VALID_STATUSES:
        return jsonify({"error": f"Status must be one of {sorted(VALID_STATUSES)}"}), 400
    if priority not in VALID_PRIORITIES:
        return jsonify({"error": f"Priority must be one of {sorted(VALID_PRIORITIES)}"}), 400

    assigned_to = data.get("assigned_to")
    if assigned_to is not None:
        assigned_to = int(assigned_to)
        if not get_membership(project_id, assigned_to):
            return jsonify({"error": "Assignee must be a member of this project"}), 400

    due_date = _parse_due_date(data.get("due_date"))
    if due_date == "invalid":
        return jsonify({"error": "due_date must be in YYYY-MM-DD format"}), 400

    task = Task(
        project_id=project_id,
        title=title,
        description=(data.get("description") or "").strip(),
        status=status,
        priority=priority,
        assigned_to=assigned_to,
        created_by=user_id,
        due_date=due_date,
    )
    db.session.add(task)
    db.session.commit()
    return jsonify({"task": task.to_dict()}), 201


def _get_task_and_check_access(task_id, user_id):
    task = Task.query.get_or_404(task_id)
    membership = get_membership(task.project_id, user_id)
    if not membership:
        return task, None, jsonify({"error": "You are not a member of this project"}), 403
    return task, membership, None, None


@tasks_bp.get("/tasks/<int:task_id>")
@jwt_required()
def get_task(task_id):
    user_id = int(get_jwt_identity())
    task, membership, err, code = _get_task_and_check_access(task_id, user_id)
    if err:
        return err, code
    return jsonify({"task": task.to_dict()}), 200


@tasks_bp.put("/tasks/<int:task_id>")
@jwt_required()
def update_task(task_id):
    user_id = int(get_jwt_identity())
    task, membership, err, code = _get_task_and_check_access(task_id, user_id)
    if err:
        return err, code

    data = request.get_json(silent=True) or {}
    is_lead = membership.role == "team_lead"
    is_involved = task.created_by == user_id or task.assigned_to == user_id

    if not is_lead and not is_involved:
        return jsonify({"error": "You can only update tasks you created or are assigned to"}), 403

    # Members who aren't leads may only change status (and add notes to description).
    if not is_lead:
        if "status" in data:
            status = (data.get("status") or "").strip().lower()
            if status not in VALID_STATUSES:
                return jsonify({"error": f"Status must be one of {sorted(VALID_STATUSES)}"}), 400
            task.status = status
        disallowed = {"title", "assigned_to", "priority", "due_date"} & set(data.keys())
        if disallowed:
            return jsonify({"error": f"Only team leads can change: {', '.join(sorted(disallowed))}"}), 403
    else:
        if "title" in data:
            title = (data.get("title") or "").strip()
            if not title or len(title) < 2:
                return jsonify({"error": "Task title must be at least 2 characters"}), 400
            task.title = title
        if "description" in data:
            task.description = (data.get("description") or "").strip()
        if "status" in data:
            status = (data.get("status") or "").strip().lower()
            if status not in VALID_STATUSES:
                return jsonify({"error": f"Status must be one of {sorted(VALID_STATUSES)}"}), 400
            task.status = status
        if "priority" in data:
            priority = (data.get("priority") or "").strip().lower()
            if priority not in VALID_PRIORITIES:
                return jsonify({"error": f"Priority must be one of {sorted(VALID_PRIORITIES)}"}), 400
            task.priority = priority
        if "assigned_to" in data:
            assigned_to = data.get("assigned_to")
            if assigned_to is not None:
                assigned_to = int(assigned_to)
                if not get_membership(task.project_id, assigned_to):
                    return jsonify({"error": "Assignee must be a member of this project"}), 400
            task.assigned_to = assigned_to
        if "due_date" in data:
            due_date = _parse_due_date(data.get("due_date"))
            if due_date == "invalid":
                return jsonify({"error": "due_date must be in YYYY-MM-DD format"}), 400
            task.due_date = due_date

    db.session.commit()
    return jsonify({"task": task.to_dict()}), 200


@tasks_bp.delete("/tasks/<int:task_id>")
@jwt_required()
def delete_task(task_id):
    user_id = int(get_jwt_identity())
    task, membership, err, code = _get_task_and_check_access(task_id, user_id)
    if err:
        return err, code

    if membership.role != "team_lead" and task.created_by != user_id:
        return jsonify({"error": "Only team leads or the task creator can delete this task"}), 403

    db.session.delete(task)
    db.session.commit()
    return jsonify({"message": "Task deleted"}), 200
