import json
import os
import unittest
from unittest.mock import patch

from src.auth import (
    AuthenticationConfigurationError,
    User,
    can_manage_registration,
    hash_password,
    load_users,
    verify_password,
)


class AuthenticationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.password_hash = hash_password("a-long-test-password")

    def tearDown(self):
        load_users.cache_clear()

    def test_password_hash_verifies_only_the_original_password(self):
        self.assertTrue(verify_password("a-long-test-password", self.password_hash))
        self.assertFalse(verify_password("incorrect-password", self.password_hash))

    def test_registration_access_respects_user_role(self):
        student = User("student@mergington.edu", "student", self.password_hash)
        faculty = User("teacher", "faculty", self.password_hash)
        administrator = User("admin", "administrator", self.password_hash)

        self.assertTrue(
            can_manage_registration(student, "student@mergington.edu")
        )
        self.assertFalse(
            can_manage_registration(student, "another@mergington.edu")
        )
        self.assertTrue(
            can_manage_registration(faculty, "another@mergington.edu")
        )
        self.assertTrue(
            can_manage_registration(administrator, "another@mergington.edu")
        )

    def test_configured_users_require_valid_hashes_and_roles(self):
        configuration = json.dumps(
            [
                {
                    "username": "student@mergington.edu",
                    "role": "student",
                    "password_hash": self.password_hash,
                }
            ]
        )
        with patch.dict(os.environ, {"MERGINGTON_USERS": configuration}):
            load_users.cache_clear()
            users = load_users()

        self.assertEqual(users["student@mergington.edu"].role, "student")

        with patch.dict(
            os.environ,
            {
                "MERGINGTON_USERS": (
                    json.dumps(
                        [
                            {
                                "username": "teacher",
                                "role": "visitor",
                                "password_hash": self.password_hash,
                            }
                        ]
                    )
                )
            },
        ):
            load_users.cache_clear()
            with self.assertRaises(AuthenticationConfigurationError):
                load_users()

    def test_missing_user_configuration_is_an_error(self):
        with patch.dict(os.environ):
            os.environ.pop("MERGINGTON_USERS", None)
            load_users.cache_clear()
            with self.assertRaises(AuthenticationConfigurationError):
                load_users()


if __name__ == "__main__":
    unittest.main()
