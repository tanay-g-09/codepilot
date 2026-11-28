import { redirect } from "next/navigation";

/** The repository list lives on the main dashboard page, so this just forwards there. */
export default function RepositoriesIndexPage() {
  redirect("/dashboard");
}
