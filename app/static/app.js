// Filters apply as soon as they change. Kept out of the HTML so the security policy can ban inline scripts.
for (const el of document.querySelectorAll("[data-autosubmit]")) el.addEventListener("change", () => el.form.submit());
