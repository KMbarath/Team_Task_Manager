from datetime import date
from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.models import Task, Project, ProjectMember

dashboard_bp = Blueprint("dashboard", __name__)


@dashboard_bp.get("")
@jwt_required()
def get_dashboard():
    user_id = int(get_jwt_identity())

    memberships = ProjectMember.query.filter_by(user_id=user_id).all()
    project_ids = [m.project_id for m in memberships]

    # Tasks assigned to me, across all my projects
    my_tasks = Task.query.filter(Task.assigned_to == user_id).all()
    all_project_tasks = Task.query.filter(Task.project_id.in_(project_ids)).all() if project_ids else []

    def summarize(tasks):
        today = date.today()
        summary = {
            "total": len(tasks),
            "todo": 0,
            "in_progress": 0,
            "done": 0,
            "overdue": 0,
        }
        for t in tasks:
            summary[t.status] = summary.get(t.status, 0) + 1
            if t.due_date and t.status != "done" and t.due_date < today:
                summary["overdue"] += 1
        return summary

    my_summary = summarize(my_tasks)
    project_summary = summarize(all_project_tasks)

    overdue_tasks = sorted(
        [t for t in my_tasks if t.due_date and t.status != "done" and t.due_date < date.today()],
        key=lambda t: t.due_date,
    )
    upcoming_tasks = sorted(
        [t for t in my_tasks if t.status != "done" and t.due_date and t.due_date >= date.today()],
        key=lambda t: t.due_date,
    )[:5]

    return jsonify({
        "project_count": len(project_ids),
        "my_tasks": my_summary,
        "all_project_tasks": project_summary,
        "overdue_tasks": [t.to_dict() for t in overdue_tasks],
        "upcoming_tasks": [t.to_dict() for t in upcoming_tasks],
    }), 200
