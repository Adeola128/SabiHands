import React from 'react';
import { renderToString } from 'react-dom/server';
import { HelmetProvider } from 'react-helmet-async';
import { Route, Routes, StaticRouter } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import Home from './pages/Home';

/** Draws the public Home page at build time, so its words show before any code has arrived. The app takes over when it starts. */
export const home = () =>
  renderToString(
    <React.StrictMode>
      <HelmetProvider>
        <StaticRouter location="/">
          <Routes>
            <Route path="/" element={<MainLayout />}>
              <Route index element={<Home />} />
            </Route>
          </Routes>
        </StaticRouter>
      </HelmetProvider>
    </React.StrictMode>,
  );
