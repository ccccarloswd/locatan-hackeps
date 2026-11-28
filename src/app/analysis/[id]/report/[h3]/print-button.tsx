"use client";
import { Download } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-700 print:hidden">
      <Download className="h-4 w-4" /> Descargar PDF
    </button>
  );
}
