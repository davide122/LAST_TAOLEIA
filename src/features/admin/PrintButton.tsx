"use client";

import { Button } from "./ui";

export function PrintButton() {
  return <Button onClick={() => window.print()}>Stampa o salva PDF</Button>;
}
