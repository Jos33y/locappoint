import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { AppLoader } from '../business/Brand'
import { Button } from '../ui'

const ProtectedRoute = ({ children }) => {
  const { user, userProfile, profileStatus, loading, signOut } = useAuth()
  const location = useLocation()

  if (loading || profileStatus === 'loading') return <AppLoader />

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />
  }

  if (!userProfile) {
    return (
      <div className="loading-container">
        <p>We could not load your account. Sign out and sign in again, or contact support@locappoint.com.</p>
        <Button variant="secondary" size="sm" onClick={signOut}>Sign out</Button>
      </div>
    )
  }

  return children
}

export default ProtectedRoute