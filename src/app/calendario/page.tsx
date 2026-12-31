import type { Metadata } from "next";
import { CalendarView } from "@/components/CalendarView";

export const metadata: Metadata = {
  title: "Calendário 2027",
  description:
    "Calendário institucional UFCSPA 2027 com filtros por mês e tipo de evento e sincronização com Google Agenda via Service Account.",
};

export default function CalendarioPage() {
  return <CalendarView />;
}
