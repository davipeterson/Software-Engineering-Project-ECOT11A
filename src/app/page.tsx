import { redirect } from "next/navigation";

// O proxy já manda cada usuário para a página inicial do seu setor.
export default function Home() {
  redirect("/login");
}
