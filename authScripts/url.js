document.addEventListener("DOMContentLoaded", () => {
    const urlInput = document.getElementById("url");
    const url2Input = document.getElementById("url2");
    const submitButton = document.getElementById("submitButton");  // Make sure this exists in `url.html`
    const statusElement = document.getElementById("status");

    if (!urlInput || !url2Input || !submitButton || !statusElement) {
        console.error("One or more elements not found!");
        return;
    }

    submitButton.addEventListener("click", async () => {
        const url = urlInput.value.trim();
        const url2 = url2Input.value.trim();
        console.log("🔗 URL entered:", url);
        
        if (!url) {
            statusElement.textContent = "Please enter the Backend Domain.";
            statusElement.style.color = "red";
            return;
        }

        if(!url2) {
            statusElement.textContent = "Please enter the Git KB Domain.";
            statusElement.style.color = "red";
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = "Submitting...";

        try {
            // Send GET request with URL as a query parameter
            const response = await fetch(`${url}/touch`, {
                method: "GET",
                headers: { "Accept": "application/json" }
            });

            const data = await response.json();

            if (response.ok) {
                console.log("URL found:", data);

                // Store the Backend URL in Chrome storage if needed
                chrome.storage.local.set({ lastCheckedURL: url }, () => {
                    console.log("Stored Backend URL:", url);
                });

                // Store the Git KB URL in Chrome storage if needed
                chrome.storage.local.set({ lastCheckedURL2: url2 }, () => {
                    console.log("Stored Git KB URL:", url2);
                });

                statusElement.textContent = "✅ URL is valid! Redirecting to Login Page";
                statusElement.style.color = "green";

                // Redirect to login.html after a short delay
                setTimeout(() => {
                    window.location.href = "login.html";
                }, 2000);


            } else {
                statusElement.textContent = data.detail || "❌ URL invalid.";
                statusElement.style.color = "red";
            }
        } catch (error) {
            console.error("Error submitting URL:", error);
            statusElement.textContent = "⚠️ Error connecting to server!";
            statusElement.style.color = "red";
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Submit";
        }
    });
});
