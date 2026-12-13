import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { SongPlayer } from "./song-player";

const track = "https://open.spotify.com/track/1234567890123456789012";
it("contacts Spotify only after it is asked to play", async () => {
  render(<SongPlayer title="Song" artist="Artist" url={track} />);
  expect(document.querySelector("iframe")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Play here" }));
  expect(document.querySelector("iframe")).toHaveAttribute("src", "https://open.spotify.com/embed/track/1234567890123456789012");
});
it("only links out for other services, and never for an unsafe link", () => {
  const { rerender } = render(<SongPlayer title="Song" artist="Artist" url="https://music.example.com/1" />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("link")).toHaveAttribute("rel", "noopener noreferrer");
  rerender(<SongPlayer title="Song" artist="Artist" url="javascript:alert(1)" />);
  expect(screen.queryByRole("link")).toBeNull();
});
