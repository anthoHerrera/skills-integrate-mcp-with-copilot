import hashlib
import hmac
import json
import os
import re
import secrets
import time
from dataclasses import dataclass
from functools import lru_cache


PASSWORD_ITERATIONS = 310_000
SESSION_LIFETIME_SECONDS = 8 * 60 * 60
SESSION_COOKIE_NAME = "mergington_session"
ROLES = {"student", "faculty", "administrator"}
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class AuthenticationConfigurationError(ValueError):
    pass


@dataclass(frozen=True)
class User:
    username: str
    role: str
    password_hash: str


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    password_hash = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PASSWORD_ITERATIONS
    )
    return (
        f"pbkdf2_sha256${PASSWORD_ITERATIONS}$"
        f"{salt.hex()}${password_hash.hex()}"
    )


DUMMY_PASSWORD_HASH = hash_password(secrets.token_urlsafe(32))


def _parse_password_hash(encoded_hash: str) -> tuple[int, bytes, bytes]:
    algorithm, iterations_text, salt_text, digest_text = encoded_hash.split("$")
    iterations = int(iterations_text)
    salt = bytes.fromhex(salt_text)
    digest = bytes.fromhex(digest_text)
    if (
        algorithm != "pbkdf2_sha256"
        or not 100_000 <= iterations <= 1_000_000
        or len(salt) < 16
        or len(digest) != hashlib.sha256().digest_size
    ):
        raise ValueError("Invalid password hash")
    return iterations, salt, digest


def verify_password(password: str, encoded_hash: str) -> bool:
    try:
        iterations, salt, expected_digest = _parse_password_hash(encoded_hash)
    except (AttributeError, ValueError):
        return False
    actual_digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, iterations
    )
    return hmac.compare_digest(actual_digest, expected_digest)


@lru_cache(maxsize=1)
def load_users() -> dict[str, User]:
    raw_users = os.environ.get("MERGINGTON_USERS")
    if not raw_users:
        raise AuthenticationConfigurationError(
            "Set MERGINGTON_USERS to a JSON array of configured accounts."
        )

    try:
        entries = json.loads(raw_users)
    except json.JSONDecodeError as error:
        raise AuthenticationConfigurationError(
            "MERGINGTON_USERS must contain valid JSON."
        ) from error

    if not isinstance(entries, list) or not entries:
        raise AuthenticationConfigurationError(
            "MERGINGTON_USERS must contain at least one account."
        )

    users: dict[str, User] = {}
    for entry in entries:
        if not isinstance(entry, dict):
            raise AuthenticationConfigurationError(
                "Each configured account must be a JSON object."
            )
        username = entry.get("username")
        role = entry.get("role")
        password_hash = entry.get("password_hash")
        if (
            not isinstance(username, str)
            or not username.strip()
            or username != username.strip()
            or not isinstance(role, str)
            or role not in ROLES
            or not isinstance(password_hash, str)
        ):
            raise AuthenticationConfigurationError(
                "Each account needs a username, a supported role, and a password hash."
            )
        try:
            _parse_password_hash(password_hash)
        except ValueError as error:
            raise AuthenticationConfigurationError(
                f"Account {username!r} has an invalid password hash."
            ) from error
        if role == "student" and not EMAIL_PATTERN.fullmatch(username):
            raise AuthenticationConfigurationError(
                "Student usernames must be email addresses."
            )
        if username in users:
            raise AuthenticationConfigurationError(
                f"Duplicate account username: {username!r}."
            )
        users[username] = User(username, role, password_hash)

    return users


def can_manage_registration(user: User, student_email: str) -> bool:
    return user.role in {"faculty", "administrator"} or (
        user.role == "student" and user.username == student_email
    )


def create_session(user: User, sessions: dict[str, tuple[User, float]]) -> str:
    token = secrets.token_urlsafe(32)
    expires_at = time.time() + SESSION_LIFETIME_SECONDS
    for old_token, (_, old_expiry) in list(sessions.items()):
        if old_expiry <= time.time():
            del sessions[old_token]
    sessions[token] = (user, expires_at)
    return token
