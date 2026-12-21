
/**
 * @description Download HTML content as a .html file. Appends the .html
 * extension if missing and revokes the object URL afterwards.
 * @param {string} htmlData - The HTML document content to download.
 * @param {string} fileName - The file name, .html is appended if missing.
 */
export function downloadHtmlFile(htmlData, fileName = "file.html") {
    const element = document.createElement("a")
    const file = new Blob([htmlData], { type: "text/html;charset=utf-8" })
    const href = URL.createObjectURL(file)
    element.href = href
    element.download = fileName.endsWith(".html") ? fileName : fileName + ".html"
    document.body.appendChild(element) // Required for this to work in Firefox
    element.click()
    document.body.removeChild(element)
    URL.revokeObjectURL(href)
}
