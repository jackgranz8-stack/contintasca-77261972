import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { tipiTransizione } from "./lib/transizioni";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // La pagina scivola di lato cambiando sezione (lib/transizioni.ts).
    defaultViewTransition: { types: tipiTransizione },
  });

  return router;
};
