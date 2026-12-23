# Mergington High School Activities API

A super simple FastAPI application that allows students to view and sign up for extracurricular activities.

## Features

- View all available extracurricular activities
- Sign in with a student, faculty, or administrator account
- Let students manage only their own registrations
- Let faculty and administrators manage registrations

## Configure accounts

The application has no built-in accounts. Configure `MERGINGTON_USERS` as a
JSON array of accounts with `username`, `role`, and `password_hash` fields.
Supported roles are `student`, `faculty`, and `administrator`; student
usernames must be email addresses.

Generate a salted PBKDF2-SHA256 password hash without echoing the password:

```
python -m src.create_password_hash
```

Set the returned hash in your deployment's secret/configuration manager, for
example:

```
MERGINGTON_USERS='[{"username":"teacher","role":"faculty","password_hash":"<generated-hash>"}]' uvicorn src.app:app
```

Create one account entry for each person who needs access. Do not commit
account configuration or passwords to source control. The application returns
an explicit configuration error if no valid accounts are configured.

Sessions use random, eight-hour, HttpOnly cookies with `SameSite=Strict` and
the `Secure` flag enabled by default. Serve the application over HTTPS. For
local HTTP-only development, set `SESSION_COOKIE_SECURE=false`; do not use
that setting in a deployed environment. Sessions are held in memory and are
invalidated when the server restarts.

## Getting Started

1. Install the dependencies:

   ```
   pip install -r requirements.txt
   ```

2. Configure at least one account as described above, then run the application:

   ```
   uvicorn src.app:app --reload
   ```

3. Open your browser and go to:
   - API documentation: http://localhost:8000/docs
   - Alternative documentation: http://localhost:8000/redoc

## API Endpoints

| Method | Endpoint                                                          | Description                                                         |
| ------ | ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| GET    | `/activities`                                                     | Get all activities with their details and current participant count |
| POST   | `/auth/login`                                                      | Sign in and create a session                                        |
| GET    | `/auth/me`                                                         | Get the current signed-in account                                   |
| POST   | `/auth/logout`                                                     | End the current session                                             |
| POST   | `/activities/{activity_name}/signup?email=student@mergington.edu` | Register a student (authenticated)                                  |
| DELETE | `/activities/{activity_name}/unregister?email=student@mergington.edu` | Unregister a student (authenticated)                             |

Activity viewing is public. Students can register or unregister only
themselves; faculty and administrators can manage any registration.

## Data Model

The application uses a simple data model with meaningful identifiers:

1. **Activities** - Uses activity name as identifier:

   - Description
   - Schedule
   - Maximum number of participants allowed
   - List of student emails who are signed up

2. **Students** - Uses email as identifier:
   - Name
   - Grade level

All data is stored in memory, which means data will be reset when the server restarts.
