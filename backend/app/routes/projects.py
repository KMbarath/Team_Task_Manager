from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.extensions import db
from app.models import Project, ProjectMember, User
from app.utils import is_project_lead, is_project_member, get_membership, is_valid_email

projects_bp = Blueprint("projects", __name__)


@projects_bp.get("")
@jwt_required()
def list_projects():
    user_id = int(get_jwt_identity())
    memberships = ProjectMember.query.filter_by(user_id=user_id).all()
    project_ids = [m.project_id for m in memberships]
    projects = Project.query.filter(Project.id.in_(project_ids)).order_by(Project.created_at.desc()).all()
    role_by_project = {m.project_id: m.role for m in memberships}
    result = []
    for p in projects:
        d = p.to_dict(include_counts=True)
        d["my_role"] = role_by_project.get(p.id)
        result.append(d)
    return jsonify({"projects": result}), 200


@projects_bp.post("")
@jwt_required()
def create_project():
    user_id = int(get_jwt_identity())
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    description = (data.get("description") or "").strip()

    if not name or len(name) < 2:
        return jsonify({"error": "Project name must be at least 2 characters"}), 400
    if len(name) > 150:
        return jsonify({"error": "Project name must be 150 characters or fewer"}), 400

    user = User.query.get(user_id)
    if user.role != "team_lead":
        return jsonify({"error": "Only team leads can create projects"}), 403

    project = Project(name=name, description=description, owner_id=user_id)
    membership = None
    try:
        db.session.add(project)
        db.session.flush()  # get project.id
        membership = ProjectMember(project_id=project.id, user_id=user_id, role="team_lead")
        db.session.add(membership)
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": "Database error while creating project", "detail": str(e)}), 500

    d = project.to_dict(include_counts=True)
    d["my_role"] = "team_lead"
    return jsonify({"project": d}), 201


@projects_bp.get("/<int:project_id>")
@jwt_required()
def get_project(project_id):
    user_id = int(get_jwt_identity())
    project = Project.query.get_or_404(project_id)
    if not is_project_member(project_id, user_id):
        return jsonify({"error": "You are not a member of this project"}), 403

    d = project.to_dict(include_counts=True)
    d["my_role"] = get_membership(project_id, user_id).role
    return jsonify({"project": d}), 200


@projects_bp.put("/<int:project_id>")
@jwt_required()
def update_project(project_id):
    user_id = int(get_jwt_identity())
    project = Project.query.get_or_404(project_id)
    if not is_project_lead(project_id, user_id):
        return jsonify({"error": "Only project leads can update the project"}), 403

    data = request.get_json(silent=True) or {}
    if "name" in data:
        name = (data.get("name") or "").strip()
        if not name or len(name) < 2:
            return jsonify({"error": "Project name must be at least 2 characters"}), 400
        if len(name) > 150:
            return jsonify({"error": "Project name must be 150 characters or fewer"}), 400
        project.name = name
    if "description" in data:
        project.description = (data.get("description") or "").strip()

    db.session.commit()
    return jsonify({"project": project.to_dict(include_counts=True)}), 200


@projects_bp.delete("/<int:project_id>")
@jwt_required()
def delete_project(project_id):
    user_id = int(get_jwt_identity())
    project = Project.query.get_or_404(project_id)
    if not is_project_lead(project_id, user_id):
        return jsonify({"error": "Only project leads can delete the project"}), 403

    db.session.delete(project)
    db.session.commit()
    return jsonify({"message": "Project deleted"}), 200


# ---------------- Members ----------------

@projects_bp.get("/<int:project_id>/members")
@jwt_required()
def list_members(project_id):
    user_id = int(get_jwt_identity())
    Project.query.get_or_404(project_id)
    if not is_project_member(project_id, user_id):
        return jsonify({"error": "You are not a member of this project"}), 403

    members = ProjectMember.query.filter_by(project_id=project_id).all()
    return jsonify({"members": [m.to_dict() for m in members]}), 200


@projects_bp.post("/<int:project_id>/members")
@jwt_required()
def add_member(project_id):
    user_id = int(get_jwt_identity())
    Project.query.get_or_404(project_id)
    if not is_project_lead(project_id, user_id):
        return jsonify({"error": "Only project leads can add members"}), 403

    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    role = (data.get("role") or "member").strip().lower()

    if not is_valid_email(email):
        return jsonify({"error": "A valid email is required"}), 400
    if role not in ("team_lead", "member"):
        return jsonify({"error": "Role must be 'team_lead' or 'member'"}), 400

    target = User.query.filter_by(email=email).first()
    if not target:
        return jsonify({"error": "No user found with that email. They must sign up first."}), 404

    if get_membership(project_id, target.id):
        return jsonify({"error": "User is already a member of this project"}), 409

    membership = ProjectMember(project_id=project_id, user_id=target.id, role=role)
    db.session.add(membership)
    db.session.commit()
    return jsonify({"member": membership.to_dict()}), 201


@projects_bp.put("/<int:project_id>/members/<int:member_user_id>")
@jwt_required()
def update_member_role(project_id, member_user_id):
    user_id = int(get_jwt_identity())
    Project.query.get_or_404(project_id)
    if not is_project_lead(project_id, user_id):
        return jsonify({"error": "Only project leads can change roles"}), 403

    membership = get_membership(project_id, member_user_id)
    if not membership:
        return jsonify({"error": "Member not found"}), 404

    data = request.get_json(silent=True) or {}
    role = (data.get("role") or "").strip().lower()
    if role not in ("team_lead", "member"):
        return jsonify({"error": "Role must be 'team_lead' or 'member'"}), 400

    project = Project.query.get(project_id)
    if membership.user_id == project.owner_id and role != "team_lead":
        return jsonify({"error": "The project owner must remain a team lead"}), 400

    membership.role = role
    db.session.commit()
    return jsonify({"member": membership.to_dict()}), 200


@projects_bp.delete("/<int:project_id>/members/<int:member_user_id>")
@jwt_required()
def remove_member(project_id, member_user_id):
    user_id = int(get_jwt_identity())
    project = Project.query.get_or_404(project_id)
    if not is_project_lead(project_id, user_id):
        return jsonify({"error": "Only project leads can remove members"}), 403

    if member_user_id == project.owner_id:
        return jsonify({"error": "Cannot remove the project owner"}), 400

    membership = get_membership(project_id, member_user_id)
    if not membership:
        return jsonify({"error": "Member not found"}), 404

    db.session.delete(membership)
    db.session.commit()
    return jsonify({"message": "Member removed"}), 200
