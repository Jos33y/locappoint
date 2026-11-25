// AdminTopbar (admin1): where you are, the way to jump anywhere (Ctrl K), and Refresh where the
// section reads the page's shared data. On phones: menu, title, search, each 44 px.
import { Menu, RefreshCw, Search } from 'lucide-react'

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '')

const AdminTopbar = ({ sectionLabel, onMenuToggle, onSearch, onRefresh, refreshing }) => (
    <header className="admin-topbar">
        <button type="button" className="admin-topbar__icon admin-topbar__menu" onClick={onMenuToggle} aria-label="Open menu">
            <Menu size={20} aria-hidden="true" />
        </button>

        <nav className="admin-topbar__crumbs" aria-label="Breadcrumb">
            <span className="admin-topbar__crumb">Admin</span>
            <span className="admin-topbar__sep" aria-hidden="true">/</span>
            <span className="admin-topbar__title" aria-current="page">{sectionLabel}</span>
        </nav>

        <div className="admin-topbar__actions">
            {onRefresh && (
                <button type="button" className="al-ib" onClick={onRefresh} disabled={refreshing} aria-label="Refresh" data-tip="Refresh" data-tip-pos="below">
                    <RefreshCw size={15} className={refreshing ? 'loading-spinner' : ''} aria-hidden="true" />
                </button>
            )}
            <button type="button" className="admin-topbar__search" onClick={onSearch} aria-label="Search and jump to a section" aria-keyshortcuts="Control+K /">
                <Search size={14} aria-hidden="true" />
                <span className="admin-topbar__search-text">Jump to a section</span>
                <kbd className="admin-kbd">{isMac() ? 'Cmd K' : 'Ctrl K'}</kbd>
            </button>
            <button type="button" className="admin-topbar__icon admin-topbar__search-icon" onClick={onSearch} aria-label="Search and jump to a section">
                <Search size={18} aria-hidden="true" />
            </button>
        </div>
    </header>
)

export default AdminTopbar
