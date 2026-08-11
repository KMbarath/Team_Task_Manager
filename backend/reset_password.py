from dotenv import load_dotenv
load_dotenv()
from app import create_app
from app.extensions import db
from app.models import User
import sys

# Change these values if you want a different email or password
EMAIL = "lead@example.com"
NEW_PASSWORD = "WpLead#2026x9Q"

app = create_app()

with app.app_context():
    user = User.query.filter_by(email=EMAIL).first()
    if not user:
        print("No user found with email:", EMAIL)
        sys.exit(1)
    user.set_password(NEW_PASSWORD)
    db.session.commit()
    print("Password updated for", EMAIL)
    print("New password:", NEW_PASSWORD)
