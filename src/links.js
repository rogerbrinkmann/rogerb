export const LINK_TITLE_LIMIT = 120;
export const LINK_URL_LIMIT = 2048;

export function validateLinkInput(title, url) {
  const cleanTitle = typeof title === "string" ? title.trim() : "";
  const cleanUrl = typeof url === "string" ? url.trim() : "";

  if (!cleanTitle) {
    return { valid: false, message: "Enter a name for the link." };
  }

  if (cleanTitle.length > LINK_TITLE_LIMIT) {
    return {
      valid: false,
      message: `Keep the name under ${LINK_TITLE_LIMIT} characters.`,
    };
  }

  if (!cleanUrl) {
    return { valid: false, message: "Enter a website URL." };
  }

  if (cleanUrl.length > LINK_URL_LIMIT) {
    return { valid: false, message: "That URL is too long." };
  }

  try {
    const parsedUrl = new URL(cleanUrl);
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      return {
        valid: false,
        message: "Links must start with http:// or https://.",
      };
    }
  } catch {
    return {
      valid: false,
      message: "Enter a complete website URL, including https://.",
    };
  }

  return {
    valid: true,
    value: { title: cleanTitle, url: cleanUrl },
  };
}
