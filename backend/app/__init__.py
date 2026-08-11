import os
from flask import Flask, jsonify
from flask_cors import CORS
from sqlalchemy import inspect, text
from app.extensions import db, jwt
from app.config import Config


def _ensure_db_schema(app):
    inspector = inspect(db.engine)
    if inspector.has_table("users"):
        columns = [col["name"] for col in inspector.get_columns("users")]
        if "role" not in columns:
            db.session.execute(
                text("ALTER TABLE users ADD COLUMN role ENUM('team_lead','member') NOT NULL DEFAULT 'member'")
            )
    if inspector.has_table("project_members"):
        columns = [col["name"] for col in inspector.get_columns("project_members")]
        if "role" in columns:
            try:
                db.session.execute(text("UPDATE project_members SET role = 'team_lead' WHERE role = 'admin'"))
                db.session.execute(
                    text("ALTER TABLE project_members MODIFY COLUMN role ENUM('team_lead','member') NOT NULL DEFAULT 'member'")
                )
            except Exception:
                pass


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    # CORS - allow the deployed frontend origin(s), configurable via env var
    origins = app.config.get("CORS_ORIGINS", "*")
    CORS(app, resources={r"/api/*": {"origins": origins}}, supports_credentials=True)

    db.init_app(app)
    jwt.init_app(app)

    from app.routes.auth import auth_bp
    from app.routes.projects import projects_bp
    from app.routes.tasks import tasks_bp
    from app.routes.dashboard import dashboard_bp
    from app.routes.messages import messages_bp

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(projects_bp, url_prefix="/api/projects")
    app.register_blueprint(tasks_bp, url_prefix="/api")
    app.register_blueprint(dashboard_bp, url_prefix="/api/dashboard")
    app.register_blueprint(messages_bp, url_prefix="/api")

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok"}), 200

    # ---- Error handlers ----
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "Not found"}), 404

    @app.errorhandler(400)
    def bad_request(e):
        return jsonify({"error": "Bad request"}), 400

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({"error": "Internal server error"}), 500

    @jwt.unauthorized_loader
    def unauthorized_callback(reason):
        return jsonify({"error": "Missing or invalid authentication token"}), 401

    @jwt.invalid_token_loader
    def invalid_token_callback(reason):
        return jsonify({"error": "Invalid token"}), 422

    @jwt.expired_token_loader
    def expired_token_callback(header, payload):
        return jsonify({"error": "Token has expired"}), 401

    with app.app_context():
        _ensure_db_schema(app)
        db.create_all()

    return app
