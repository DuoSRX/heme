class Heme < Formula
  desc "Demand-driven streaming image engine and 15 built-in codecs in pure Blood"
  homepage "https://heme.cc/"
  version "0.7.4"
  license "MIT"

  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.4/heme-v0.7.4-macos-arm64.tar.gz"
      sha256 "5b8a826e41fe5a258f6af91e56ab9ee52f81f1128a22dcc88e42884b1896dffb"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.4/heme-v0.7.4-linux-arm64.tar.gz"
      sha256 "a8d738c8c906e69d0cf63629dd3d84f64e431070593d7b0e96482d430517399d"
    else
      url "https://github.com/DuoSRX/heme/releases/download/v0.7.4/heme-v0.7.4-linux-x86_64.tar.gz"
      sha256 "ba80c0283755e7c53a5ba0d558b8b1fb735ee918f28ce0cdc2707e73092b3a56"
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
