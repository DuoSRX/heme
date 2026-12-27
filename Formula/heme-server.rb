class HemeServer < Formula
  desc "Standalone imgproxy-style HTTP image CDN powered by Heme"
  homepage "https://heme.cc/"
  version "0.4.2"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.2/heme-server-v0.4.2-macos-arm64.tar.gz"
      sha256 "6b63e1992518718bd52712f13dc95f0672e3c70e1bbe6a36af706706ce06414f"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.2/heme-server-v0.4.2-linux-arm64.tar.gz"
      sha256 "3c8de16dbe85fbe81835b5521b58c57dac0e192c1b766d512847ed0a590dd99f"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.4.2/heme-server-v0.4.2-linux-x86_64.tar.gz"
      sha256 "961cab4135d4443dd88a09eed3e5d7ac929811af45db98714404aed27cc74aca"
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
