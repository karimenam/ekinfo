const MAX_REQUEST_SIZE = 20 * 1024 * 1024;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_FILE_SIZE = 18 * 1024 * 1024;
const MAX_FILES = 5;

const services = new Set([
  "Creative studio & campaigns",
  "The answer-first blog",
  "The membership academy",
  "The digital-product shop",
  "The micro-task marketplace",
  "Automation, in the open",
  "Community & conversation",
  "An actually useful assistant",
  "Analytics & ad insights",
  "Something else entirely"
]);

const contentTypes = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
};

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function textField(form, name) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function validEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/contact") {
      return jsonResponse(404, { ok: false, code: "not_found" });
    }
    if (request.method !== "POST") {
      return jsonResponse(405, { ok: false, code: "invalid_request" });
    }

    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) {
      return jsonResponse(403, { ok: false, code: "invalid_request" });
    }

    if (!env.EMAIL || typeof env.EMAIL.send !== "function" ||
        !env.CONTACT_RATE_LIMITER || typeof env.CONTACT_RATE_LIMITER.limit !== "function" ||
        !validEmail(env.CONTACT_TO || "") || !validEmail(env.CONTACT_FROM || "")) {
      return jsonResponse(503, { ok: false, code: "notConfigured" });
    }

    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    const { success: withinLimit } = await env.CONTACT_RATE_LIMITER.limit({ key: clientIp });
    if (!withinLimit) {
      return jsonResponse(429, { ok: false, code: "rateLimited" });
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > MAX_REQUEST_SIZE) {
      return jsonResponse(413, { ok: false, code: "totalTooLarge" });
    }

    if (!(request.headers.get("Content-Type") || "").toLowerCase().includes("multipart/form-data")) {
      return jsonResponse(400, { ok: false, code: "invalidRequest" });
    }

    let form;
    try {
      form = await request.formData();
    } catch (error) {
      return jsonResponse(400, { ok: false, code: "invalidRequest" });
    }

    if (textField(form, "company_website")) {
      return jsonResponse(400, { ok: false, code: "blocked" });
    }

    const name = textField(form, "name");
    const email = textField(form, "email");
    const service = textField(form, "service");
    const projectMessage = textField(form, "message");
    if (name.length < 1 || name.length > 100 || !validEmail(email) ||
        !services.has(service) || projectMessage.length < 1 || projectMessage.length > 5000) {
      return jsonResponse(400, { ok: false, code: "invalidRequest" });
    }

    const fileEntries = form.getAll("attachments").filter(function (entry) {
      return typeof entry !== "string" && entry.size > 0;
    });
    if (fileEntries.length > MAX_FILES) {
      return jsonResponse(400, { ok: false, code: "tooMany" });
    }

    let totalFileSize = 0;
    const attachments = [];
    for (const file of fileEntries) {
      const extension = file.name.split(".").pop().toLowerCase();
      const contentType = contentTypes[extension];
      if (file.size > MAX_FILE_SIZE) {
        return jsonResponse(400, { ok: false, code: "fileTooLarge" });
      }
      if (!contentType) {
        return jsonResponse(400, { ok: false, code: "unsupported" });
      }

      totalFileSize += file.size;
      if (totalFileSize > MAX_TOTAL_FILE_SIZE) {
        return jsonResponse(413, { ok: false, code: "totalTooLarge" });
      }

      const filename = file.name
        .replace(/[\u0000-\u001f\u007f"\\/]/g, "_")
        .slice(0, 160);
      attachments.push({
        filename,
        type: contentType,
        disposition: "attachment",
        content: await file.arrayBuffer()
      });
    }

    const emailText = [
      "New project inquiry for EK's Info & Tech",
      "",
      "Name: " + name,
      "Email: " + email,
      "Service: " + service,
      "",
      "Project details:",
      projectMessage,
      "",
      "Attachments: " + (attachments.length
        ? attachments.map(function (attachment) { return attachment.filename; }).join(", ")
        : "None")
    ].join("\n");

    try {
      await env.EMAIL.send({
        to: env.CONTACT_TO,
        from: env.CONTACT_FROM,
        replyTo: { email, name },
        subject: "Project inquiry: " + service,
        text: emailText,
        attachments
      });
    } catch (error) {
      const errorCode = error && typeof error.code === "string" ? error.code : "unknown";
      console.error("Cloudflare email delivery failed:", errorCode);
      if (errorCode === "E_RATE_LIMIT_EXCEEDED" || errorCode === "E_DAILY_LIMIT_EXCEEDED") {
        return jsonResponse(429, { ok: false, code: "rateLimited" });
      }
      return jsonResponse(502, { ok: false, code: "deliveryFailed" });
    }

    return jsonResponse(200, { ok: true });
  }
};
