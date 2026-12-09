'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './pages.module.css';

export function PageVideo({src, title, previewDocument}: {src:string; title:string; previewDocument?:Document}) {
  const [open,setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  const player = <iframe className={styles.pageVideo} src={src} title={title} loading={previewDocument ? 'eager' : 'lazy'}
    referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen; encrypted-media; picture-in-picture" allowFullScreen />;
  if (!previewDocument) return player;

  // The responsive preview deliberately disables scripts. Mount only the
  // provider player in the editor document so its playback scripts can run.
  const host = previewDocument.defaultView?.frameElement?.ownerDocument.body;
  return <>
    <button type="button" ref={trigger} aria-haspopup="dialog" className={styles.videoPreviewButton} onClick={()=>setOpen(true)}>▶ Play video preview</button>
    {open && host && createPortal(<dialog ref={dialog} aria-label={title} className={styles.videoPreviewDialog}
      onClose={()=>{setOpen(false);trigger.current?.focus({preventScroll:true});}}>
      <div><strong>{title}</strong><button type="button" autoFocus onClick={()=>dialog.current?.close()}>Close</button></div>
      {player}
    </dialog>,host)}
  </>;
}
