class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://heme.cc/"
  version "0.7.2"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.2/heme-v0.7.2-macos-arm64.tar.gz"
      sha256 "2f865ab79a729dcc8fcc6123a9b35ae5cf9014fb2df2b503c05ac72b60454c40"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.2/heme-v0.7.2-linux-arm64.tar.gz"
      sha256 "fdf5f58af218cf25686c91d4ff96c22d6d64ec8ab34a87c1e6e5bd2c92702b43"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.2/heme-v0.7.2-linux-x86_64.tar.gz"
      sha256 "98dd51ed6d6102bf2dc5696fd6e08dcaf94fe3960aaeb1eb9306fa459e7fb96b"
    end
  end

  def install
    bin.install "heme"
    doc.install "README.md", "CHANGELOG.md", "LICENSE"
  end

  test do
    assert_match "heme #{version}", shell_output("#{bin}/heme --version")
  end
end
