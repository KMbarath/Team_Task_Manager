from dotenv import load_dotenv
load_dotenv()

from app import create_app
from app.extensions import db
from app.models import User
import sys

EMAIL = "lead@example.com"
HASH = "$2b$12$zO0oP9iefkz.xRteXSZKHujV42fDr7kNfggJPjAOs/rSAgNiyI89K"

app = create_app()

with app.app_context():
    user = User.query.filter_by(email=EMAIL).first()
    if not user:
        print("No user found with email:", EMAIL)
        sys.exit(1)
    user.password_hash = HASH
    db.session.commit()
    print("Applied hash for", EMAIL)
