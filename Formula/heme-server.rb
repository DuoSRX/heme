class HemeServer < Formula
  desc "Standalone imgproxy-style HTTP image CDN powered by Heme"
  homepage "https://heme.cc/"
  version "0.6.0"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.6.0/heme-server-v0.6.0-macos-arm64.tar.gz"
      sha256 "5c86e0d51227189256a972d06d0d125a3d51d11e4b6b62f82e89e38fecc61986"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.6.0/heme-server-v0.6.0-linux-arm64.tar.gz"
      sha256 "d9b6e1cda6d05c9696e0469e4af8d3100e932aa07aa04491f05045ebe23fece4"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.6.0/heme-server-v0.6.0-linux-x86_64.tar.gz"
      sha256 "eacac935ccd728e07faa7790a651ce23be08e124581af976c87986ab38088ba0"
    end
  end

  def install
    bin.install "heme-server"
    doc.install "README.md", "CHANGELOG.md", "LICENSE"
  end

  test do
    assert_match "heme-server #{version}", shell_output("#{bin}/heme-server --version")
  end
end
