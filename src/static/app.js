document.addEventListener("DOMContentLoaded", () => {
  const activitiesList = document.getElementById("activities-list");
  const activitySelect = document.getElementById("activity");
  const signupContainer = document.getElementById("signup-container");
  const signupForm = document.getElementById("signup-form");
  const emailInput = document.getElementById("email");
  const loginForm = document.getElementById("login-form");
  const accountStatus = document.getElementById("account-status");
  const logoutButton = document.getElementById("logout-button");
  const authMessage = document.getElementById("auth-message");
  const messageDiv = document.getElementById("message");
  let currentUser = null;

  function showMessage(element, text, type) {
    element.textContent = text;
    element.className = `message ${type}`;
    setTimeout(() => element.classList.add("hidden"), 5000);
  }

  function updateAccountView() {
    const signedIn = currentUser !== null;
    loginForm.classList.toggle("hidden", signedIn);
    accountStatus.classList.toggle("hidden", !signedIn);
    logoutButton.classList.toggle("hidden", !signedIn);
    signupContainer.classList.toggle("hidden", !signedIn);

    if (!signedIn) {
      accountStatus.textContent = "Sign in to register for activities.";
      accountStatus.classList.remove("hidden");
      emailInput.readOnly = false;
      emailInput.value = "";
      return;
    }

    accountStatus.textContent = `Signed in as ${currentUser.username} (${currentUser.role})`;
    emailInput.readOnly = currentUser.role === "student";
    emailInput.value =
      currentUser.role === "student" ? currentUser.username : "";
  }

  async function fetchActivities() {
    try {
      const response = await fetch("/activities");
      if (!response.ok) {
        throw new Error("Unable to load activities");
      }
      const activities = await response.json();
      activitiesList.replaceChildren();
      while (activitySelect.options.length > 1) {
        activitySelect.remove(1);
      }

      Object.entries(activities).forEach(([name, details]) => {
        const activityCard = document.createElement("div");
        activityCard.className = "activity-card";

        const title = document.createElement("h4");
        title.textContent = name;
        activityCard.appendChild(title);

        const description = document.createElement("p");
        description.textContent = details.description;
        activityCard.appendChild(description);

        const schedule = document.createElement("p");
        const scheduleLabel = document.createElement("strong");
        scheduleLabel.textContent = "Schedule: ";
        schedule.append(scheduleLabel, document.createTextNode(details.schedule));
        activityCard.appendChild(schedule);

        const availability = document.createElement("p");
        const availabilityLabel = document.createElement("strong");
        availabilityLabel.textContent = "Availability: ";
        availability.append(
          availabilityLabel,
          document.createTextNode(
            `${details.max_participants - details.participants.length} spots left`
          )
        );
        activityCard.appendChild(availability);

        const participantsContainer = document.createElement("div");
        participantsContainer.className = "participants-container";
        if (details.participants.length > 0) {
          const participantsSection = document.createElement("div");
          participantsSection.className = "participants-section";
          const participantsTitle = document.createElement("h5");
          participantsTitle.textContent = "Participants:";
          participantsSection.appendChild(participantsTitle);

          const participantsList = document.createElement("ul");
          participantsList.className = "participants-list";
          details.participants.forEach((email) => {
            const participant = document.createElement("li");
            const participantEmail = document.createElement("span");
            participantEmail.className = "participant-email";
            participantEmail.textContent = email;
            participant.appendChild(participantEmail);

            const canUnregister =
              currentUser &&
              (currentUser.role === "faculty" ||
                currentUser.role === "administrator" ||
                (currentUser.role === "student" &&
                  currentUser.username === email));
            if (canUnregister) {
              const button = document.createElement("button");
              button.className = "delete-btn";
              button.type = "button";
              button.textContent = "Unregister";
              button.dataset.activity = name;
              button.dataset.email = email;
              button.addEventListener("click", handleUnregister);
              participant.appendChild(button);
            }
            participantsList.appendChild(participant);
          });
          participantsSection.appendChild(participantsList);
          participantsContainer.appendChild(participantsSection);
        } else {
          const emptyMessage = document.createElement("p");
          emptyMessage.textContent = "No participants yet";
          participantsContainer.appendChild(emptyMessage);
        }
        activityCard.appendChild(participantsContainer);
        activitiesList.appendChild(activityCard);

        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        activitySelect.appendChild(option);
      });
    } catch (error) {
      activitiesList.textContent =
        "Failed to load activities. Please try again later.";
      console.error("Error fetching activities:", error);
    }
  }

  async function handleUnregister(event) {
    const button = event.currentTarget;
    const activity = button.dataset.activity;
    const email = button.dataset.email;

    try {
      const response = await fetch(
        `/activities/${encodeURIComponent(
          activity
        )}/unregister?email=${encodeURIComponent(email)}`,
        { method: "DELETE" }
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "An error occurred");
      }

      showMessage(messageDiv, result.message, "success");
      await fetchActivities();
    } catch (error) {
      showMessage(
        messageDiv,
        error.message || "Failed to unregister. Please try again.",
        "error"
      );
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(loginForm);
    try {
      const response = await fetch("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formData.get("username"),
          password: formData.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "Sign in failed");
      }

      currentUser = result;
      loginForm.reset();
      updateAccountView();
      authMessage.classList.add("hidden");
      await fetchActivities();
    } catch (error) {
      showMessage(
        authMessage,
        error.message || "Sign in failed. Please try again.",
        "error"
      );
    }
  });

  logoutButton.addEventListener("click", async () => {
    try {
      const response = await fetch("/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Sign out failed");
      }
      currentUser = null;
      updateAccountView();
      await fetchActivities();
    } catch (error) {
      showMessage(
        authMessage,
        error.message || "Sign out failed. Please try again.",
        "error"
      );
    }
  });

  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = emailInput.value;
    const activity = activitySelect.value;

    try {
      const response = await fetch(
        `/activities/${encodeURIComponent(
          activity
        )}/signup?email=${encodeURIComponent(email)}`,
        { method: "POST" }
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.detail || "An error occurred");
      }

      showMessage(messageDiv, result.message, "success");
      signupForm.reset();
      updateAccountView();
      await fetchActivities();
    } catch (error) {
      showMessage(
        messageDiv,
        error.message || "Failed to sign up. Please try again.",
        "error"
      );
    }
  });

  async function restoreSession() {
    try {
      const response = await fetch("/auth/me");
      if (response.ok) {
        currentUser = await response.json();
      } else if (response.status !== 401) {
        throw new Error("Unable to restore the current session");
      }
    } catch (error) {
      showMessage(
        authMessage,
        error.message || "Unable to check sign-in status.",
        "error"
      );
    }
    updateAccountView();
    await fetchActivities();
  }

  restoreSession();
});
