import Image from "next/image";

// The picture is the icon of the app, `app/icon.svg`, which Next.js serves
// at this address.
export function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Image
        src="/icon.svg"
        alt=""
        width={28}
        height={28}
        className="shrink-0"
      />
      Case Review Demo
    </span>
  );
}
