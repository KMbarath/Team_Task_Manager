import re
from app.models import ProjectMember

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def is_valid_email(email):
    return bool(email) and bool(EMAIL_RE.match(email))


def get_membership(project_id, user_id):
    return ProjectMember.query.filter_by(project_id=project_id, user_id=user_id).first()


def is_project_lead(project_id, user_id):
    m = get_membership(project_id, user_id)
    return bool(m and m.role == "team_lead")


def is_project_member(project_id, user_id):
    return get_membership(project_id, user_id) is not None
