import { ExternalLink } from "lucide-react";

import { cn } from "@/lib/utils";

interface EnlacePdfProps {
  url: string;
  numeroFolio: number;
  className?: string;
}

export const esPdf = (formato: string) => formato.toLowerCase() === "pdf";

export function EnlacePdf({ url, numeroFolio, className }: EnlacePdfProps) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-2 rounded font-medium text-primario underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-acento",
        className
      )}
    >
      Abrir el PDF del folio {numeroFolio}
      <ExternalLink aria-hidden className="size-4" />
    </a>
  );
}
