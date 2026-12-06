

export const getId = (item) => item?._id ?? item?.id;

export function money(amount, lang) {
  const formatted = new Intl.NumberFormat(lang === "ar" ? "ar-SY" : "en-US", {
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);
  return `${formatted} ${lang === "ar" ? "ل.س" : "SYP"}`;
}

export function niceDate(value, lang) {
  if (!value) return "";
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-SY" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date(value));
}
