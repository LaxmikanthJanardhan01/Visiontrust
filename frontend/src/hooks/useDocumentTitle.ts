import { useEffect } from 'react';

export function useDocumentTitle(pageTitle: string) {
  useEffect(() => {
    document.title = pageTitle
      ? `${pageTitle} · VISIONTRUST — Evidence Over Blind Trust.`
      : 'VISIONTRUST — Evidence Over Blind Trust.';
  }, [pageTitle]);
}
