import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import DesignPage from "./DesignPage";
import { fetchFromServers } from "../services/stashr";

jest.mock("../services/stashr", () => ({ fetchFromServers: jest.fn() }));
const open = (url) => render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/design" element={<DesignPage />} /></Routes></MemoryRouter>);

test("shows the ShineOne Estate header, the project's options and no other company text", async () => {
  fetchFromServers.mockResolvedValue({ options: [{ name: "Chajja doors", pages: ["https://x/a1.png"] }, { name: "", pages: ["https://x/b1.png", "https://x/b2.png"] }] });
  const { container } = open("/design#house-abc234");
  expect(await screen.findByAltText("Option 1, Chajja doors")).toHaveAttribute("src", "https://x/a1.png");
  expect(fetchFromServers).toHaveBeenCalledWith("/public/shine/designs/house-abc234");
  fireEvent.click(screen.getByText("Option 2"));
  expect(screen.getByAltText("Option 2")).toHaveAttribute("src", "https://x/b1.png");
  fireEvent.click(screen.getByLabelText("Page 2"));
  expect(screen.getByAltText("Option 2")).toHaveAttribute("src", "https://x/b2.png");
  expect(container.querySelector(".dsn-brand")).toHaveTextContent("ShineOne Estate");
  expect(container.textContent).not.toMatch(/whatsapp|call|@/i);
});

test("says so when the link is not active, and does not ask the server for a bad code", async () => {
  fetchFromServers.mockReset().mockRejectedValue(new Error("HTTP 404"));
  open("/design#old-link");
  expect(await screen.findByText(/not active/)).toBeInTheDocument();
  fetchFromServers.mockClear();
  open("/design#../../x");
  expect((await screen.findAllByText(/not active/)).length).toBeGreaterThan(0);
  expect(fetchFromServers).not.toHaveBeenCalled();
});
