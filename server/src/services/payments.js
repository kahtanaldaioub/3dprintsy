export const paymentMethods = [
  { id: "cod", nameEn: "Cash on delivery", nameAr: "الدفع عند الاستلام" },
  { id: "sham_cash", nameEn: "Sham Cash", nameAr: "شام كاش" },
  { id: "bank_transfer", nameEn: "Bank transfer", nameAr: "تحويل مصرفي" }
];

export function isPaymentMethod(value) {
  return paymentMethods.some((method) => method.id === value);
}
