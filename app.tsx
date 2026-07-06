import type { ComponentChildren } from "preact";
import { Badge } from "./components/Badge.tsx";

interface AppProps {
  children: ComponentChildren;
  /** URL of the built client islands bundle, injected as a module script. */
  clientEntry: string;
}

// HTML shell (was Fresh's _app.tsx + _layout.tsx). Wraps every page.
export function App({ children, clientEntry }: AppProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>transit-dashboard</title>
        <link rel="stylesheet" href="/styles.css" />
        <script type="module" src={clientEntry} />
      </head>
      <body>
        <header>
          <nav>
            <ul>
              <li>
                <a href="/" class="logo">
                  🚌
                </a>
              </li>
              <li>
                <a href="/">Home</a>
              </li>
              <li>
                <a href="/stops">Stops</a>
              </li>
              <li>
                <a href="/routes">Routes</a>
              </li>
            </ul>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <Badge />
        </footer>
      </body>
    </html>
  );
}
