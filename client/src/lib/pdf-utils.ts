import jsPDF from "jspdf";
import { ROBOTO_REGULAR, ROBOTO_BOLD } from "./pdf-fonts";

export function registerRobotoFont(doc: jsPDF) {
  doc.addFileToVFS("Roboto-Regular.ttf", ROBOTO_REGULAR);
  doc.addFont("Roboto-Regular.ttf", "Roboto", "normal");
  doc.addFileToVFS("Roboto-Bold.ttf", ROBOTO_BOLD);
  doc.addFont("Roboto-Bold.ttf", "Roboto", "bold");
}

export function formatCurrency(amount: number, currency: string = "INR"): string {
  const symbolMap: Record<string, string> = {
    INR: "\u20B9", USD: "$", EUR: "\u20AC", GBP: "\u00A3", AED: "AED ",
    SGD: "S$", AUD: "A$", CAD: "C$", JPY: "\u00A5", CNY: "CN\u00A5",
  };
  const sym = symbolMap[currency] || (currency + " ");
  return sym + amount.toLocaleString("en-IN", { minimumFractionDigits: 2 });
}
