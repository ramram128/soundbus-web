import { Suspense, lazy } from "react";
import { AppProvider } from "./store.jsx";
import { Header } from "./components/Header.jsx";
import { DevTools } from "./components/DevTools.jsx";
import Home from "./pages/Home.jsx";
import Results from "./pages/Results.jsx";
import { useRoute } from "./router.js";

// The pages after the search are only downloaded when someone gets there.
const Checkout = lazy(() => import("./pages/Checkout.jsx"));
const BookingPage = lazy(() => import("./pages/BookingPage.jsx"));
const MyBookings = lazy(() => import("./pages/MyBookings.jsx"));

function Page({ route }) {
  const { path, query } = route;
  if (path === "/search") return <Results query={query} />;
  if (path === "/checkout") return <Checkout query={query} />;
  if (path === "/bookings") return <MyBookings />;
  const m = path.match(/^\/booking\/([0-9a-f-]{36})$/);
  if (m) return <BookingPage id={m[1]} query={query} />;
  return <Home />;
}

function Shell() {
  const route = useRoute();
  return (
    <>
      <Header path={route.path} />
      <main className="page">
        <Suspense fallback={<div className="wrap section"><div className="skeleton tall" /></div>}>
          <Page route={route} />
        </Suspense>
      </main>
      <DevTools />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
