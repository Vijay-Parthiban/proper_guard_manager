import { Navigate, useParams } from "react-router-dom"

/** @deprecated Use `/profiles/:id/general` — kept for bookmarks. */
export const ProfileEditor = () => {
  const { id } = useParams<{ id: string }>()
  if (!id) {
    return <p className="text-danger">Missing profile id</p>
  }
  return <Navigate to={`/profiles/${id}/general`} replace />
}
