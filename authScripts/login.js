document.addEventListener("DOMContentLoaded", async () => {

    const baseUrl = await getBaseUrl();

    const usernameInput = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const statusElement = document.getElementById("status");
    const loginForm = document.getElementById("loginForm");

    if (!usernameInput || !passwordInput || !statusElement || !loginForm) {
        console.error("One or more elements not found!");
        return;
    }

    // ✅ Fix: Properly select the input field associated with the toggle button
    document.querySelectorAll(".toggle-password").forEach(button => {
        button.addEventListener("click", () => {
            const input = button.closest(".input-group").querySelector("input"); // Fix
            if (input.type === "password") {
                input.type = "text";
                button.innerHTML = '<i class="fas fa-eye-slash"></i>'; // Show eye-slash icon
            } else {
                input.type = "password";
                button.innerHTML = '<i class="fas fa-eye"></i>'; // Show eye icon
            }
        });
    });

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault(); // ✅ Prevents page refresh

        const username = usernameInput.value.trim();
        let password = passwordInput.value.trim();

        if (!username || !password) {
            statusElement.textContent = "Please enter username and password.";
            statusElement.style.color = "red";
            return;
        }

        // Send plain password (no encryption)
        try {
            const response = await fetch(`${baseUrl}/auth/login`, {
                method: "POST",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                body: new URLSearchParams({ username, password }),
            });

            const data = await response.json();

            if (response.ok) {
                console.log("Login successful:", data);

                // Store token in Chrome storage
                chrome.storage.local.set({ accessToken: data.access_token }, () => {
                    console.log("Token stored:", data.access_token);
                });

                statusElement.textContent = "Login successful! Redirecting to dashboard.....";
                statusElement.style.color = "green";

                 // Redirect to geniecommands.html after a short delay
                setTimeout(() => {
                    window.location.href = "../sidepanel.html";
                }, 2000);
            } else {
                console.log("Login failed:",data);
                statusElement.textContent = data.detail?.[0]?.ctx?.reason || data.detail || "Login failed!";
                statusElement.style.color = "red";
            }
        } catch (error) {
            console.error("Error logging in:", error);
            statusElement.textContent = "Error connecting to server! Ensure you have set the correct URL";
            statusElement.style.color = "red";
        }
    });
});

// Removed AES encryption helper; passwords are sent plainly over HTTPS

async function getBaseUrl() {
    return new Promise((resolve) => {
        chrome.storage.local.get("lastCheckedURL", (data) => {
            resolve(data.lastCheckedURL || null);
        });
    });
}
