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

// 관람객 앱. 운영자 앱은 다른 주소(ops/)에 따로 있다.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider root=".">
      <HashRouter>
        <Routes>
          <Route path="/" element={<Today />} />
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
    </DataProvider>
  </StrictMode>,
);
