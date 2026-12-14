import { lazy, Suspense, useEffect } from "react";
import { fetchMe } from "./api";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Galaxy from "./components/Galaxy";

// The builder pulls in KaTeX, so it is only downloaded when someone opens it.
const Builder = lazy(() => import("./pages/Builder"));
const Portal = lazy(() => import("./pages/Portal"));

export default function App() {
  const { pathname } = useLocation();

  // The builder and portal stay calm: they are working screens.
  const showcase = pathname !== "/builder" && pathname !== "/admin";

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  // The API sleeps on the free hosting plan. A harmless request on arrival wakes it
  // while the page is loading, so the first sign-in doesn't wait for a cold start.
  useEffect(() => {
    fetchMe().catch(() => undefined);
  }, []);

  return (
    <Suspense
      fallback={
        <div className="route-loading" role="status">
          <span className="loader" />
          Loading…
        </div>
      }
    >
      {showcase && <Galaxy />}
      <div className="page" key={pathname}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/builder" element={<Builder />} />
          <Route path="/admin" element={<Portal />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </Suspense>
  );
}
