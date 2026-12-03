import { AnnotationsPage } from "./AnnotationsPage"

export function AdminAnnotations({ userRole = 0 }) {
  return (
    // <div className="div--expand padding--medium">
      <AnnotationsPage userRole={userRole} />
    // </div>
  )
}