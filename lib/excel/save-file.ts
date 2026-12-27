/** Browser only. Fetches a workbook and hands it over as a download. Throws when the answer is not an Excel file. */
export async function saveFile(url: string) {
  const response = await fetch(url)
  // A session that ended is sent to the sign-in page, which answers 200: follow it rather than saving that page as a file.
  if (response.redirected) return window.location.assign(response.url)
  const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1]
  if (!response.ok || !name) throw new Error("Not a file")

  const link = document.createElement("a")
  link.href = URL.createObjectURL(await response.blob())
  link.download = name
  link.click()
  // Later, not at once: some browsers read the file after the click has returned.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
