import { Navigate, Route, Routes } from 'react-router-dom'
import NotFound from '../NotFound'
import { Catalog } from './Catalog'
import { HeroList, HeroPage } from './Heroes'
import TierList from './TierList'

/** Loaded with React.lazy: hero data and artwork must stay out of the home page bundle. */
export default function Wiki() {
  return <Routes>
    <Route index element={<Navigate to="/wiki/heroes" replace />} />
    <Route path="heroes" element={<HeroList />} />
    <Route path="heroes/:heroId" element={<HeroPage />} />
    <Route path="tier-list" element={<TierList />} />
    {(['items', 'runes', 'badges', 'spells'] as const).map(kind => <Route key={kind} path={kind} element={<Catalog key={kind} kind={kind} />} />)}
    <Route path="*" element={<NotFound />} />
  </Routes>
}
