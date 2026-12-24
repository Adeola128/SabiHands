import React from 'react';
import { Outlet } from 'react-router-dom';
import PageGate from '../components/PageGate';
import Header from '../components/Header';
import Footer from '../components/Footer';
import './MainLayout.css';

const MinimalProfileLayout: React.FC = () => (
  <div className="layout-root">
    <Header />
    <main className="layout-main">
      <PageGate><Outlet /></PageGate>
    </main>
    <Footer />
  </div>
);

export default MinimalProfileLayout;
