import Storefront from "./Storefront.jsx";
import { AppProvider, useAppContext } from "./context/AppContext.jsx";

function AppContent() {
  const { checkingSession } = useAppContext();
  if (checkingSession) {
    return <div className="loading-screen">KOTHAR <span>·</span> Opening the workshop…</div>;
  }
  return <Storefront />;
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
