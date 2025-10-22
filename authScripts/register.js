document.addEventListener("DOMContentLoaded", async () => {

    const baseUrl = await getBaseUrl();

    const registerForm = document.getElementById("registerForm");
    const emailInput = document.getElementById("email");
    const usernameInput = document.getElementById("username");
    const fullNameInput = document.getElementById("full_name");
    const companyNameInput = document.getElementById("company_name");
    const passwordInput = document.getElementById("password");
    const confirmPasswordInput = document.getElementById("confirm_password");
    const statusElement = document.getElementById("status");

    if (!registerForm || !emailInput || !usernameInput || !fullNameInput || !companyNameInput || !passwordInput || !confirmPasswordInput || !statusElement) {
        console.error("One or more elements not found!");
        return;
    }

    // ✅ Add event listener for password toggle buttons
    document.querySelectorAll(".toggle-password").forEach(button => {
        button.addEventListener("click", () => {
            const input = button.parentElement.previousElementSibling;
            if (input.type === "password") {
                input.type = "text";
                button.innerHTML = '<i class="fas fa-eye-slash"></i>'; // Show eye-slash icon
            } else {
                input.type = "password";
                button.innerHTML = '<i class="fas fa-eye"></i>'; // Show eye icon
            }
        });
    });

    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault(); // ✅ Prevents form from reloading the page

        const email = emailInput.value.trim();
        const username = usernameInput.value.trim();
        const full_name = fullNameInput.value.trim();
        const company_name = companyNameInput.value.trim();
        let password = passwordInput.value.trim();
        let confirm_password = confirmPasswordInput.value.trim();

        if (!email || !username || !full_name || !company_name || !password || !confirm_password) {
            statusElement.textContent = "Please enter all details.";
            statusElement.style.color = "red";
            return;
        }

        if (password !== confirm_password) {
            statusElement.textContent = "Passwords do not match!";
            statusElement.style.color = "red";
            return;
        }

        // Send plain password (no encryption)
        try {
            const response = await fetch(`${baseUrl}/auth/register`, {
                method: "POST",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ email, username, full_name, company_name, password, confirm_password }),
            });

            const data = await response.json();

            if (response.ok) {
                console.log("Registration successful:", data);
                statusElement.textContent = "Registration successful! Redirecting to login.....";
                statusElement.style.color = "green";

                setTimeout(() => {
                    window.location.href = "login.html";
                }, 2000);

            } else {
                console.log("Registration failed:",data);
                statusElement.textContent = data.detail?.[0]?.ctx?.reason || data.detail || "Login failed!";
                statusElement.style.color = "red";
            }
        } catch (error) {
            console.error("Error registering:", error);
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