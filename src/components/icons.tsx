const paths = {
  garden: "M12 21v-9m0 0c0-4 2-6.5 6.5-7 .3 4.800-1.700 7-6.500 7Zm0 3c-3.800 0-6-1.800-6.500-5.500C9.500 9.500 12 11 12 15ZM4 21h16",
  write: "M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 3L8.500 19 4 20Z",
  journal: "M6 3.500h11a1.500 1.500 0 0 1 1.500 1.500v15.500H7A1.500 1.500 0 0 1 5.500 19V4.500M9 8.500h6M9 12h6",
  you: "M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20.500c.600-4 3.500-6 7.500-6s6.900 2 7.500 6",
  close: "M6 6l12 12M18 6L6 18",
  back: "M14.500 5.500L8 12l6.500 6.500",
} as const;
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
