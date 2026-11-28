import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { DataProvider } from '../ui/shell';
import Board from './Board';
import { Calendar, Day } from './Calendar';
import { Spikes, Review, Vacancy, Input, OScore, OMenu } from './Lists';
import '../ui/styles.css';
import { V5Provider } from '../v5/shell';
import V5Ops from '../v5/Ops';

// 운영자 앱(주소 ops/). 관람객 앱과 메뉴·주소가 따로다. 자료 파일은 한 단계 위에 있다.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider root="..">
      <V5Provider root="..">
      <HashRouter>
        <Routes>
          <Route path="/" element={<V5Ops />} />
          <Route path="/board" element={<Board />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/day/:date" element={<Day />} />
          <Route path="/spikes" element={<Spikes />} />
          <Route path="/review" element={<Review />} />
          <Route path="/vacancy" element={<Vacancy />} />
          <Route path="/input" element={<Input />} />
          <Route path="/score" element={<OScore />} />
          <Route path="/menu" element={<OMenu />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
      </V5Provider>
    </DataProvider>
  </StrictMode>,
);
