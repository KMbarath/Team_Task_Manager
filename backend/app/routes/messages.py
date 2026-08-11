from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.extensions import db
from app.models import Message, Project
from app.utils import is_project_member

messages_bp = Blueprint("messages", __name__)

@messages_bp.get("/projects/<int:project_id>/messages")
@jwt_required()
def list_messages(project_id):
    user_id = int(get_jwt_identity())
    Project.query.get_or_404(project_id)
    if not is_project_member(project_id, user_id):
        return jsonify({"error": "You are not a member of this project"}), 403

    messages = Message.query.filter_by(project_id=project_id).order_by(Message.created_at.asc()).all()
    return jsonify({"messages": [m.to_dict() for m in messages]}), 200


@messages_bp.post("/projects/<int:project_id>/messages")
@jwt_required()
def post_message(project_id):
    user_id = int(get_jwt_identity())
    Project.query.get_or_404(project_id)
    if not is_project_member(project_id, user_id):
        return jsonify({"error": "You are not a member of this project"}), 403

    data = request.get_json(silent=True) or {}
    content = (data.get("content") or "").strip()
    if not content:
        return jsonify({"error": "Message content cannot be empty"}), 400

    message = Message(project_id=project_id, user_id=user_id, content=content)
    db.session.add(message)
    db.session.commit()
    return jsonify({"message": message.to_dict()}), 201
