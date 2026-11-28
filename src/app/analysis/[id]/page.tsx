import { AnalysisView } from "./analysis-view";

// Página dinámica (depende del id): no se intenta prerenderizar.
export const instant = false;

/** /analysis/:id — pasa el id a la vista (cliente), que consulta la API. */
export default async function AnalysisPage({ params }: PageProps<"/analysis/[id]">) {
  const { id } = await params;
  return <AnalysisView id={id} />;
}
