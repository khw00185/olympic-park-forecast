import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { DataProvider } from '../ui/shell';
import Today from './Today';
import Hours from './Hours';
import { Shows, ShowDetail } from './Shows';
import Return from './Return';
import Ask from './Ask';
import { More, Score } from './More';
import '../ui/styles.css';
import { V5Provider } from '../v5/shell';
import V5Today from '../v5/Today';
import V5When from '../v5/When';
import V5Before from '../v5/Before';
import V5Courses from '../v5/Courses';

// 관람객 앱. 운영자 앱은 다른 주소(ops/)에 따로 있다.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider root=".">
      <V5Provider root=".">
      <HashRouter>
        <Routes>
          <Route path="/" element={<V5Today />} />
          <Route path="/when" element={<V5When />} />
          <Route path="/before" element={<V5Before />} />
          <Route path="/courses" element={<V5Courses />} />
          <Route path="/today-v1" element={<Today />} />
          <Route path="/hours" element={<Hours />} />
          <Route path="/shows" element={<Shows />} />
          <Route path="/shows/:seq" element={<ShowDetail />} />
          <Route path="/return" element={<Return />} />
          <Route path="/ask" element={<Ask />} />
          <Route path="/more" element={<More />} />
          <Route path="/score" element={<Score />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
      </V5Provider>
    </DataProvider>
  </StrictMode>,
);
