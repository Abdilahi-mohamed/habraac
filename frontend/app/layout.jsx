import "@fontsource-variable/inter";
import "./style.css";
import "./theme.css";
export const metadata = { title: "Habraac • Personal planner" };
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
