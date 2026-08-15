import sqlite3
import hashlib
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE = os.path.join(BASE_DIR, "database.db")


# -----------------------------
# Create Database Table
# -----------------------------
def create_table():
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            display_name TEXT DEFAULT '',
            bio TEXT DEFAULT '',
            email TEXT DEFAULT '',
            default_lang TEXT DEFAULT 'es',
            theme TEXT DEFAULT 'dark',
            ai_provider TEXT DEFAULT 'gemini'
        )
    """)
    
    # Simple migration logic for existing tables
    try: cursor.execute("ALTER TABLE users ADD COLUMN display_name TEXT DEFAULT ''")
    except: pass
    try: cursor.execute("ALTER TABLE users ADD COLUMN bio TEXT DEFAULT ''")
    except: pass
    try: cursor.execute("ALTER TABLE users ADD COLUMN email TEXT DEFAULT ''")
    except: pass
    try: cursor.execute("ALTER TABLE users ADD COLUMN default_lang TEXT DEFAULT 'es'")
    except: pass
    try: cursor.execute("ALTER TABLE users ADD COLUMN theme TEXT DEFAULT 'dark'")
    except: pass
    try: cursor.execute("ALTER TABLE users ADD COLUMN ai_provider TEXT DEFAULT 'gemini'")
    except: pass

    conn.commit()
    conn.close()


# -----------------------------
# Password Encryption
# -----------------------------
def hash_password(password, salt=None):
    if salt is None:
        salt = os.urandom(16).hex()
    hashed = hashlib.pbkdf2_hmac('sha256', password.encode(), salt.encode(), 100000).hex()
    return f"{salt}${hashed}"


# -----------------------------
# Add New User
# -----------------------------
def add_user(username, password, email=""):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            INSERT INTO users(username,password,email)
            VALUES (?,?,?)
            """,
            (username, hash_password(password), email)
        )
        conn.commit()
        return True
    except sqlite3.IntegrityError:
        return False
    finally:
        conn.close()


# -----------------------------
# Login Verification
# -----------------------------
def login_user(username, password):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT id, password FROM users
        WHERE username=?
        """,
        (username,)
    )

    result = cursor.fetchone()

    if not result:
        conn.close()
        return False
        
    user_id, db_password = result
    
    if "$" in db_password:
        salt, hashed = db_password.split("$")
        is_valid = (hashlib.pbkdf2_hmac('sha256', password.encode(), salt.encode(), 100000).hex() == hashed)
    else:
        # Legacy unsalted SHA256 fallback
        is_valid = (hashlib.sha256(password.encode()).hexdigest() == db_password)
        if is_valid:
            # Transparent re-hash to new format
            new_hash = hash_password(password)
            cursor.execute("UPDATE users SET password=? WHERE id=?", (new_hash, user_id))
            conn.commit()

    conn.close()
    return is_valid


# -----------------------------
# Display All Users
# -----------------------------
def get_users():
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    cursor.execute("SELECT id,username FROM users")
    data = cursor.fetchall()
    conn.close()
    return data

# -----------------------------
# Get User Profile
# -----------------------------
def get_profile(username):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    cursor.execute(
        "SELECT username, bio, email, default_lang, theme, ai_provider FROM users WHERE username=?",
        (username,)
    )
    result = cursor.fetchone()
    conn.close()

    if result:
        return {
            "username": result[0],
            "bio": result[1],
            "email": result[2],
            "default_lang": result[3],
            "theme": result[4],
            "ai_provider": result[5]
        }
    return None

# -----------------------------
# Update User Profile
# -----------------------------
def update_profile(old_username, new_username, bio, email, default_lang, theme, ai_provider):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            UPDATE users 
            SET username=?, bio=?, email=?, default_lang=?, theme=?, ai_provider=?
            WHERE username=?
            """,
            (new_username, bio, email, default_lang, theme, ai_provider, old_username)
        )
        conn.commit()
        return True, new_username
    except sqlite3.IntegrityError:
        return False, "Username already taken"
    except Exception as e:
        print("Profile Update Error:", e)
        return False, str(e)
    finally:
        conn.close()
