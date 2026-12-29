export function upcomingEvents(events, now = new Date()) {
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");

  return events
    .filter((event) => {
      const lastDay = event.endDate || event.startDate;
      return !lastDay || lastDay >= today;
    })
    .sort(
      (a, b) =>
        (a.startDate || "9999").localeCompare(b.startDate || "9999") ||
        a.title.localeCompare(b.title),
    );
}

export function formatEventDates({ startDate, endDate }) {
  if (!startDate) {
    return endDate ? `Until ${formatDate(endDate)}` : "Date unknown";
  }

  return endDate && endDate !== startDate
    ? `${formatDate(startDate)} – ${formatDate(endDate)}`
    : formatDate(startDate);
}

function formatDate(value) {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
