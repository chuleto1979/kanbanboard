import { KanbanBoard } from "@/components/KanbanBoard";
import { AuthGate } from "@/components/AuthGate";

export default function Home() {
  return (
    <AuthGate>
      <KanbanBoard />
    </AuthGate>
  );
}
